import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import CustomFormField, { FormFieldType } from '@/components/CustomFormField';
import { toast } from 'react-toastify';
import { useRouter, useParams } from 'next/navigation';

interface PropertyFormValues {
  title: string;
  description: string;
  price: number;
  photo: string;
  bedrooms: number;
  bathrooms: number;
  guests?: number;
  country: string;
}

const EditPropertyPage = () => {
  const { id } = useParams();
  const form = useForm<PropertyFormValues>({
    defaultValues: {
      title: '',
      description: '',
      price: 0,
      photo: '',
      bedrooms: 1,
      bathrooms: 1,
      guests: 1,
      country: '',
    },
  });
  const { handleSubmit, control, reset, formState: { isSubmitting } } = form;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const fetchProperty = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/properties/${id}`);
        if (!res.ok) throw new Error('Failed to fetch property');
        const data = await res.json();
        reset({
          title: data.title || '',
          description: data.description || '',
          price: data.price || 0,
          photo: data.photo || '',
          bedrooms: Number(data.bedrooms) || 1,
          bathrooms: Number(data.bathrooms) || 1,
          guests: Number(data.guests) || 1,
          country: data.country || '',
        });
      } catch (err) {
        setError('Error loading property');
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchProperty();
  }, [id, reset]);

  const onSubmit = async (data: PropertyFormValues) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/properties/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Failed to update property');
      toast.success('Property updated successfully!');
      router.push('/dashboard');
    } catch (err) {
      toast.error('Error updating property');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-8">Loading property...</div>;
  if (error) return <div className="p-8 text-red-500">{error}</div>;

  return (
    <div className="max-w-xl mx-auto p-8">
      <h1 className="text-2xl font-bold mb-6">Edit Property</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <CustomFormField
          control={control}
          name="title"
          label="Title"
          placeholder="Property title"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="description"
          label="Description"
          placeholder="Property description"
          fieldType={FormFieldType.TEXTAREA}
        />
        <CustomFormField
          control={control}
          name="price"
          label="Price"
          placeholder="Property price"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="photo"
          label="Photo URL"
          placeholder="Image URL"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="bedrooms"
          label="Bedrooms"
          placeholder="Number of bedrooms"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="bathrooms"
          label="Bathrooms"
          placeholder="Number of bathrooms"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="guests"
          label="Guests"
          placeholder="Number of guests"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="country"
          label="Country"
          placeholder="Country"
          fieldType={FormFieldType.INPUT}
        />
        <button
          type="submit"
          disabled={loading || isSubmitting}
          className="w-full bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  );
};

export default EditPropertyPage; 